/**
 * DB 주도 크롤러 팩토리
 * regions 테이블의 crawlerType에 따라 크롤러 인스턴스를 동적으로 생성
 *
 * 새 API 기반 코트 추가: courts 테이블에 행 추가 + court_api_mappings 등록만으로 완료
 * 새 Playwright 코트 추가: 크롤러 클래스 작성 + PLAYWRIGHT_CRAWLER_REGISTRY 등록
 */
import { db } from '../db/client.js';
import { regions, courts } from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { YonginBaseCrawler } from './api-based/yongin-base-crawler.js';
import { HwaseongBaseCrawler } from './api-based/hwaseong-base-crawler.js';
import { FmcsRentBaseCrawler } from './api-based/fmcs-rent-crawler.js';
import { NamyangjuBaseCrawler } from './api-based/namyangju-crawler.js';
import { AnsanBaseCrawler } from './api-based/ansan-crawler.js';
import { MangpoCrawler } from './mangpo-crawler.js';
import type { BaseCrawler } from './base-crawler.js';
import type { YonginFacilityConfig, HwaseongFacilityConfig } from './api-based/types.js';

export type CrawlerType =
	| 'PLAYWRIGHT'
	| 'YONGIN_API'
	| 'HWASEONG_API'
	| 'FMCS_RENT_API'
	| 'NAMYANGJU_API'
	| 'ANSAN_API';

/**
 * GitHub 러너(해외 IP)에서는 접속이 안 되는 지역(regions.code). 이 지역은 Vercel icn1에서
 * `/api/cron/crawl-api?scope=domestic`으로 따로 돌고, GitHub 수집(`--skip-domestic`)에서는 뺀다.
 * 안산은 HTTP 404, 관악·경기 광주는 접속 타임아웃 58~59회 연속(2026-12-02~03).
 */
export const DOMESTIC_IP_REGIONS = new Set(['ANSAN', 'GWANAK', 'GWANGJU']);

// Playwright 크롤러 레지스트리
// 새 Playwright 크롤러 추가 시 여기만 수정
const PLAYWRIGHT_CRAWLER_REGISTRY: Record<string, new () => BaseCrawler> = {
	MANGPO: MangpoCrawler
};

// 추상 클래스의 구체적인 서브클래스 (팩토리 전용)
class DynamicYonginCrawler extends YonginBaseCrawler {}
class DynamicHwaseongCrawler extends HwaseongBaseCrawler {}
class DynamicFmcsRentCrawler extends FmcsRentBaseCrawler {}
class DynamicNamyangjuCrawler extends NamyangjuBaseCrawler {}
class DynamicAnsanCrawler extends AnsanBaseCrawler {}

// 고정 ID + 월 단위 조회 계열: HwaseongFacilityConfig 하나로 생성한다
const STATIC_ID_CRAWLERS: Record<string, new (config: HwaseongFacilityConfig) => BaseCrawler> = {
	HWASEONG_API: DynamicHwaseongCrawler,
	FMCS_RENT_API: DynamicFmcsRentCrawler,
	NAMYANGJU_API: DynamicNamyangjuCrawler,
	ANSAN_API: DynamicAnsanCrawler
};

function groupBy<T>(arr: T[], keyFn: (item: T) => string): Record<string, T[]> {
	return arr.reduce(
		(acc, item) => {
			const key = keyFn(item);
			(acc[key] ??= []).push(item);
			return acc;
		},
		{} as Record<string, T[]>
	);
}

/**
 * DB에서 활성화된 regions/courts를 읽어 크롤러 인스턴스 배열을 반환
 */
/** domesticOnly: true면 DOMESTIC_IP_REGIONS만, false면 그 지역을 빼고, 없으면 전부 */
export async function buildCrawlersFromDb(
	filterTypes?: CrawlerType[],
	domesticOnly?: boolean
): Promise<BaseCrawler[]> {
	const activeRegions = await db.select().from(regions);
	const activeCourts = await db.select().from(courts).where(eq(courts.isActive, true));

	const crawlers: BaseCrawler[] = [];
	const playwrightAdded = new Set<string>();

	for (const region of activeRegions) {
		const regionCourts = activeCourts.filter((c) => c.regionId === region.id);
		if (regionCourts.length === 0) continue;

		const crawlerType = region.crawlerType ?? 'PLAYWRIGHT';
		if (filterTypes && !filterTypes.includes(crawlerType as CrawlerType)) continue;
		if (domesticOnly !== undefined && DOMESTIC_IP_REGIONS.has(region.code) !== domesticOnly)
			continue;

		switch (crawlerType) {
			case 'YONGIN_API': {
				if (!region.apiUrl) {
					console.warn(`[Factory] YONGIN region '${region.code}' has no apiUrl, skipping`);
					break;
				}
				// facilityKey별로 그룹화 → facilityKey 1개 = 크롤러 1개
				const byFacility = groupBy(regionCourts, (c) => c.facilityKey ?? '');
				for (const [facilityKey, facilityCourts] of Object.entries(byFacility)) {
					if (!facilityKey) continue;
					const sortMode =
						(facilityCourts[0]?.courtSortMode as 'numeric' | 'alpha' | null) ?? 'numeric';
					const config: YonginFacilityConfig = {
						crawlerName: `${facilityKey}Crawler`,
						displayName: facilityCourts[0].name,
						facilityKey,
						apiUrl: region.apiUrl,
						monthsToFetch: region.monthsToFetch ?? 2,
						batchSize: region.batchSize ?? 10,
						sortMode
					};
					crawlers.push(new DynamicYonginCrawler(config));
				}
				break;
			}

			case 'HWASEONG_API':
			case 'FMCS_RENT_API':
			case 'NAMYANGJU_API':
			case 'ANSAN_API': {
				if (!region.apiUrl) {
					console.warn(`[Factory] ${crawlerType} region '${region.code}' has no apiUrl, skipping`);
					break;
				}
				// facilityKey별로 그룹화 → facilityKey 1개 = 크롤러 1개
				const byFacility = groupBy(regionCourts, (c) => c.facilityKey ?? '');
				for (const [facilityKey, facilityCourts] of Object.entries(byFacility)) {
					if (!facilityKey) continue;
					const config: HwaseongFacilityConfig = {
						crawlerName: `${facilityKey}Crawler`,
						displayName: facilityCourts[0].name,
						facilityKey,
						apiUrl: region.apiUrl,
						monthsToFetch: region.monthsToFetch ?? 2
					};
					crawlers.push(new STATIC_ID_CRAWLERS[crawlerType](config));
				}
				break;
			}

			case 'PLAYWRIGHT':
			default: {
				// facilityKey로 등록된 Playwright 크롤러 조회 (중복 방지)
				for (const court of regionCourts) {
					const key = court.facilityKey;
					if (!key || playwrightAdded.has(key)) continue;
					const CrawlerClass = PLAYWRIGHT_CRAWLER_REGISTRY[key];
					if (CrawlerClass) {
						crawlers.push(new CrawlerClass());
						playwrightAdded.add(key);
					} else {
						console.warn(`[Factory] PLAYWRIGHT_CRAWLER_REGISTRY에 '${key}' 없음. 등록 필요.`);
					}
				}
				break;
			}
		}
	}

	return crawlers;
}
