/**
 * 화성 통합예약(yeyak.hscity.go.kr) 로그인 세션.
 *
 * 2026-11-30 개편으로 예약현황 API가 회원 전용이 됐다 — 비로그인이면 200 + `{"required":true}`만 온다.
 * 이 사이트는 한 계정이 한 기기에서만 로그인된다(새 로그인이 기존 세션을 끊는다).
 * 화성 시설 크롤러 여러 개가 한 프로세스에서 병렬로 돌므로 로그인은 모듈 전체에서 한 번만 하고 쿠키를 공유한다.
 */

const ORIGIN = 'https://yeyak.hscity.go.kr';

let session: Promise<string> | null = null;

export class HwaseongLoginRequiredError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'HwaseongLoginRequiredError';
	}
}

/** 응답이 비로그인 거절(`{"required":true}`)인지 */
export function isLoginRequired(data: unknown): boolean {
	return typeof data === 'object' && data !== null && (data as { required?: unknown }).required === true;
}

async function login(): Promise<string> {
	const memberId = process.env.HWASEONG_MEMBER_ID;
	const password = process.env.HWASEONG_MEMBER_PW;
	if (!memberId || !password) {
		throw new HwaseongLoginRequiredError('HWASEONG_MEMBER_ID / HWASEONG_MEMBER_PW 환경변수가 없다');
	}

	const res = await fetch(`${ORIGIN}/login/loginAjax.do`, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
			'X-Requested-With': 'XMLHttpRequest',
			Referer: `${ORIGIN}/1062/3030/memberLogin.do`
		},
		body: new URLSearchParams({ memberId, userPassword: password, returnUrl: '' }).toString()
	});
	if (!res.ok) throw new Error(`화성 로그인 HTTP ${res.status}`);

	const data = (await res.json()) as { RESULT?: string; PARAM_MESSAGE?: string };
	if (data.RESULT !== 'SUCCESS') {
		// 비밀번호 오류·휴면·약관 재동의 등은 사람이 사이트에서 직접 풀어야 한다
		throw new HwaseongLoginRequiredError(`화성 로그인 실패: ${data.RESULT ?? '?'} ${data.PARAM_MESSAGE ?? ''}`.trim());
	}

	const cookie = res.headers
		.getSetCookie()
		.map((c) => c.split(';')[0])
		.join('; ');
	if (!cookie) throw new Error('화성 로그인 응답에 세션 쿠키가 없다');
	return cookie;
}

/**
 * 공유 세션 쿠키.
 * 계정 문제(HwaseongLoginRequiredError)는 실패를 고정해 같은 프로세스에서 다시 로그인하지 않는다 —
 * 크롤러 8개 × 재시도로 틀린 비밀번호를 수십 번 넣으면 계정이 잠길 수 있다. 네트워크 오류만 다음 호출에서 재시도.
 */
export function getHwaseongSession(): Promise<string> {
	if (!session) {
		session = login().catch((e) => {
			if (!(e instanceof HwaseongLoginRequiredError)) session = null;
			throw e;
		});
	}
	return session;
}

/**
 * 세션이 만료됐을 때 호출. `staleCookie`가 아직 현재 세션일 때만 버린다 —
 * 병렬 요청들이 동시에 만료를 보고 각자 재로그인하면 서로를 로그아웃시키기 때문.
 */
export async function invalidateHwaseongSession(staleCookie: string): Promise<void> {
	if (session && (await session.catch(() => null)) === staleCookie) session = null;
}

/** 테스트 전용 */
export function resetHwaseongSessionForTest(): void {
	session = null;
}
