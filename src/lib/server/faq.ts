export type FaqItem = { question: string; answer: string };

/**
 * 팁 마크다운의 `**Q. 질문**` 다음 줄 `A. 답변` 쌍을 뽑는다 (FAQPage 구조화 데이터용).
 * 이 형식이 아닌 예전 글은 빈 배열 — 그 경우 FAQPage를 내보내지 않는다.
 */
export function extractFaq(markdown: string): FaqItem[] {
	const items: FaqItem[] = [];
	const re = /\*\*Q\.\s*(.+?)\*\*\s*\n\s*A\.\s*([\s\S]+?)(?=\n\s*\n|\n\s*\*\*Q\.|$)/g;
	for (const m of markdown.matchAll(re)) {
		const answer = m[2].replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim();
		if (answer) items.push({ question: m[1].trim(), answer });
	}
	return items;
}
