/**
 * IndexNow로 새·수정 URL을 검색엔진에 알린다 (네이버 서치어드바이저 수동 수집 요청 대체).
 * 키는 공개 값이다 — 엔진이 https://courtnow.info/{key}.txt 를 받아 소유를 확인한다(static/에 있음).
 *
 * 사용: npm run indexnow -- https://courtnow.info/content/a https://courtnow.info/content/b
 * produce-content.ts가 글을 저장한 뒤 자동으로 호출한다.
 */
const HOST = 'courtnow.info';
const KEY = '01d86515ea5e008c73b4f2bc2d9690fb';
// 참여 엔진끼리 공유되지만 네이버(유입 83%)는 직접 알린다
const ENDPOINTS = ['https://searchadvisor.naver.com/indexnow', 'https://www.bing.com/indexnow'];

export async function submitIndexNow(urls: string[]): Promise<void> {
	if (urls.length === 0) return;
	const body = JSON.stringify({
		host: HOST,
		key: KEY,
		keyLocation: `https://${HOST}/${KEY}.txt`,
		urlList: urls
	});
	for (const endpoint of ENDPOINTS) {
		try {
			const res = await fetch(endpoint, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json; charset=utf-8' },
				body
			});
			// 200·202가 접수. 그 외는 저장 자체를 막을 일이 아니라 경고만 남긴다
			const ok = res.status === 200 || res.status === 202;
			console.log(`  IndexNow ${new URL(endpoint).host}: ${res.status}${ok ? '' : ' ' + (await res.text()).slice(0, 200)}`);
		} catch (err) {
			console.warn(`  IndexNow ${new URL(endpoint).host} 실패:`, err);
		}
	}
}

if (process.argv[1]?.endsWith('indexnow.ts')) {
	const urls = process.argv.slice(2).filter((u) => u.startsWith(`https://${HOST}/`));
	if (urls.length === 0) {
		console.error(`Usage: npm run indexnow -- https://${HOST}/content/<slug> ...`);
		process.exit(1);
	}
	await submitIndexNow(urls);
}
