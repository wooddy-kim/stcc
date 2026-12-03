import { describe, it, expect, vi } from 'vitest';

// db 클라이언트만 모킹 — schema/drizzle는 실제 모듈 사용 (단순 객체라 무해)
vi.mock('../../db/client', () => {
	const regionRows = [
		{
			id: 1,
			code: 'SUWON',
			crawlerType: 'PLAYWRIGHT',
			apiUrl: null,
			monthsToFetch: 2,
			batchSize: 10
		},
		{
			id: 2,
			code: 'YONGIN',
			crawlerType: 'YONGIN_API',
			apiUrl: 'http://y',
			monthsToFetch: 2,
			batchSize: 10
		},
		{
			id: 3,
			code: 'HWASEONG',
			crawlerType: 'HWASEONG_API',
			apiUrl: 'http://h',
			monthsToFetch: 2,
			batchSize: 10
		},
		{
			id: 4,
			code: 'GUNPO',
			crawlerType: 'FMCS_RENT_API',
			apiUrl: 'http://g',
			monthsToFetch: 2,
			batchSize: 10
		},
		{
			id: 5,
			code: 'ANSAN',
			crawlerType: 'ANSAN_API',
			apiUrl: 'http://a',
			monthsToFetch: 2,
			batchSize: 10
		}
	];
	const courtRows = [
		{
			id: 10,
			regionId: 1,
			facilityKey: 'MANGPO',
			isActive: true,
			name: '망포',
			courtSortMode: 'alpha'
		},
		{
			id: 20,
			regionId: 2,
			facilityKey: 'YONGIN',
			isActive: true,
			name: '골드',
			courtSortMode: 'numeric'
		},
		{
			id: 30,
			regionId: 3,
			facilityKey: 'YEOUL',
			isActive: true,
			name: '여울',
			courtSortMode: 'numeric'
		},
		{
			id: 40,
			regionId: 4,
			facilityKey: 'GUNPO02-14',
			isActive: true,
			name: '시민',
			courtSortMode: 'numeric'
		},
		{
			id: 50,
			regionId: 5,
			facilityKey: 'ANSAN-87',
			isActive: true,
			name: '각골',
			courtSortMode: 'numeric'
		}
	];
	return {
		db: {
			select: () => ({
				// regions 경로: await 시 regionRows / courts 경로: .where() 호출 시 courtRows
				from: () => {
					const thenable: any = Promise.resolve(regionRows);
					thenable.where = () => Promise.resolve(courtRows);
					return thenable;
				}
			})
		}
	};
});

import { buildCrawlersFromDb } from '../crawler-factory';

describe('buildCrawlersFromDb filterTypes', () => {
	it('필터 없으면 전체(5개) 크롤러 생성', async () => {
		const crawlers = await buildCrawlersFromDb();
		expect(crawlers.length).toBe(5);
	});

	it("['ANSAN_API'] 필터 시 안산 크롤러 1개만", async () => {
		const crawlers = await buildCrawlersFromDb(['ANSAN_API']);
		expect(crawlers.map((c) => c.getCrawlerName())).toEqual(['ANSAN-87Crawler']);
	});

	it("['FMCS_RENT_API'] 필터 시 군포 크롤러 1개만", async () => {
		const crawlers = await buildCrawlersFromDb(['FMCS_RENT_API']);
		expect(crawlers.map((c) => c.getCrawlerName())).toEqual(['GUNPO02-14Crawler']);
	});

	it("['YONGIN_API'] 필터 시 용인 크롤러 1개만", async () => {
		const crawlers = await buildCrawlersFromDb(['YONGIN_API']);
		expect(crawlers.length).toBe(1);
	});

	it("['PLAYWRIGHT'] 필터 시 망포 1개만", async () => {
		const crawlers = await buildCrawlersFromDb(['PLAYWRIGHT']);
		expect(crawlers.length).toBe(1);
	});
});

describe('buildCrawlersFromDb domesticOnly', () => {
	it('true면 국내 IP 지역(안산)만', async () => {
		const crawlers = await buildCrawlersFromDb(undefined, true);
		expect(crawlers.map((c) => c.getCrawlerName())).toEqual(['ANSAN-87Crawler']);
	});

	it('false면 국내 IP 지역을 뺀다', async () => {
		const crawlers = await buildCrawlersFromDb(undefined, false);
		expect(crawlers.length).toBe(4);
		expect(crawlers.map((c) => c.getCrawlerName())).not.toContain('ANSAN-87Crawler');
	});
});
