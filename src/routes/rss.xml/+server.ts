import type { RequestHandler } from './$types';
import { db } from '$lib/server/db/client';
import { tips } from '$lib/server/db/schema';
import { desc, eq } from 'drizzle-orm';

const site = 'https://courtnow.info';

const esc = (s: string) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// 네이버 서치어드바이저 RSS 제출용 — 팁 글 신규 발행을 빨리 수집시키기 위함
export const GET: RequestHandler = async () => {
	const rows = await db
		.select({
			title: tips.title,
			slug: tips.slug,
			excerpt: tips.excerpt,
			createdAt: tips.createdAt
		})
		.from(tips)
		.where(eq(tips.isPublished, true))
		.orderBy(desc(tips.createdAt))
		.limit(50);

	const items = rows
		.map((t) => {
			const url = `${site}/content/${t.slug}`;
			const pubDate = t.createdAt ? `\n\t\t<pubDate>${t.createdAt.toUTCString()}</pubDate>` : '';
			return `	<item>
		<title>${esc(t.title)}</title>
		<link>${url}</link>
		<guid isPermaLink="true">${url}</guid>
		<description>${esc(t.excerpt ?? '')}</description>${pubDate}
	</item>`;
		})
		.join('\n');

	const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
	<title>CourtNow 테니스 팁</title>
	<link>${site}/content</link>
	<description>수도권 공공 테니스장 예약 현황 CourtNow의 테니스 팁과 가이드</description>
	<language>ko</language>
${items}
</channel>
</rss>`;

	return new Response(rss, {
		headers: {
			'Content-Type': 'application/rss+xml; charset=utf-8',
			'Cache-Control': 'max-age=3600, s-maxage=3600'
		}
	});
};
