import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
	getHwaseongSession,
	invalidateHwaseongSession,
	isLoginRequired,
	resetHwaseongSessionForTest,
	HwaseongLoginRequiredError
} from '../api-based/hwaseong-session';

function loginResponse(result: string, cookie = 'JSESSIONID=abc; Path=/; HttpOnly') {
	return new Response(JSON.stringify({ RESULT: result, PARAM_MESSAGE: '메시지' }), {
		status: 200,
		headers: { 'Set-Cookie': cookie, 'Content-Type': 'application/json' }
	});
}

const fetchMock = vi.fn();

beforeEach(() => {
	resetHwaseongSessionForTest();
	fetchMock.mockReset();
	vi.stubGlobal('fetch', fetchMock);
	process.env.HWASEONG_MEMBER_ID = 'id';
	process.env.HWASEONG_MEMBER_PW = 'pw';
});
afterEach(() => {
	vi.unstubAllGlobals();
});

describe('hwaseong session', () => {
	it('병렬 호출은 로그인 한 번을 공유하고 쿠키 이름=값만 넘긴다', async () => {
		fetchMock.mockResolvedValue(loginResponse('SUCCESS'));
		const cookies = await Promise.all([getHwaseongSession(), getHwaseongSession(), getHwaseongSession()]);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(cookies).toEqual(['JSESSIONID=abc', 'JSESSIONID=abc', 'JSESSIONID=abc']);
		const body = String(fetchMock.mock.calls[0][1].body);
		expect(body).toContain('memberId=id');
		expect(body).toContain('userPassword=pw');
	});

	it('만료 신고는 현재 세션일 때만 버려 재로그인이 한 번만 일어난다', async () => {
		fetchMock
			.mockResolvedValueOnce(loginResponse('SUCCESS', 'JSESSIONID=old'))
			.mockResolvedValueOnce(loginResponse('SUCCESS', 'JSESSIONID=new'));
		const old = await getHwaseongSession();
		await invalidateHwaseongSession(old);
		const fresh = await getHwaseongSession();
		await invalidateHwaseongSession(old); // 늦게 도착한 다른 요청의 만료 신고
		expect(await getHwaseongSession()).toBe(fresh);
		expect(fresh).toBe('JSESSIONID=new');
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it('계정 문제로 실패하면 같은 프로세스에서 다시 로그인하지 않는다', async () => {
		fetchMock.mockResolvedValue(loginResponse('FAIL'));
		await expect(getHwaseongSession()).rejects.toBeInstanceOf(HwaseongLoginRequiredError);
		await expect(getHwaseongSession()).rejects.toBeInstanceOf(HwaseongLoginRequiredError);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it('네트워크 오류는 다음 호출에서 다시 로그인한다', async () => {
		fetchMock.mockRejectedValueOnce(new Error('fetch failed')).mockResolvedValueOnce(loginResponse('SUCCESS'));
		await expect(getHwaseongSession()).rejects.toThrow('fetch failed');
		await expect(getHwaseongSession()).resolves.toBe('JSESSIONID=abc');
	});

	it('환경변수가 없으면 요청 없이 실패한다', async () => {
		delete process.env.HWASEONG_MEMBER_PW;
		await expect(getHwaseongSession()).rejects.toBeInstanceOf(HwaseongLoginRequiredError);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('isLoginRequired는 비로그인 거절 응답만 잡는다', () => {
		expect(isLoginRequired({ required: true })).toBe(true);
		expect(isLoginRequired({ useCntList: [] })).toBe(false);
		expect(isLoginRequired(null)).toBe(false);
	});
});
