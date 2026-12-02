import { describe, it, expect } from 'vitest';
import { extractFaq } from '../faq';

describe('extractFaq', () => {
	it('Q/A 쌍을 순서대로 뽑고 답변의 마크다운 강조를 지운다', () => {
		const md = `## 자주 묻는 질문

**Q. 40 다음은 뭐예요?**
A. 한 포인트 더 따면 **게임**입니다.
40-40이면 듀스입니다.

**Q. 러브는 무슨 뜻인가요?**
A. 0점입니다.

## 핵심 정리`;
		expect(extractFaq(md)).toEqual([
			{ question: '40 다음은 뭐예요?', answer: '한 포인트 더 따면 게임입니다. 40-40이면 듀스입니다.' },
			{ question: '러브는 무슨 뜻인가요?', answer: '0점입니다.' }
		]);
	});

	it('FAQ 형식이 없으면 빈 배열', () => {
		expect(extractFaq('## 제목\n\n본문만 있다.')).toEqual([]);
	});
});
