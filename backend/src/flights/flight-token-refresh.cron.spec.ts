import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosHeaders } from 'axios';
import { ChartCronLeaderService } from '../chart-cron/chart-cron-leader.service';
import { createRetryingAxiosClient } from '../common/retrying-axios';
import { FlightApiSessionService } from './flight-api-session.service';
import { FlightTokenRefreshCron } from './flight-token-refresh.cron';
import { FlightsService } from './flights.service';

jest.mock('../common/retrying-axios', () => ({
  createRetryingAxiosClient: jest.fn(),
}));

const now = Math.floor(Date.now() / 1000);

function jwt(exp: number, nameid = 'user-1') {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256' })}.${encode({ nameid, exp })}.sig`;
}

const CURRENT = jwt(now + 50);
const RENEWED = jwt(now + 1850);

describe('FlightTokenRefreshCron', () => {
  const get = jest.fn();
  const search = jest.fn();
  const findExpiringSession = jest.fn();
  const replaceToken = jest.fn();
  const isLeader = jest.fn();
  let cron: FlightTokenRefreshCron;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.mocked(createRetryingAxiosClient).mockReturnValue({
      get,
    } as unknown as ReturnType<typeof createRetryingAxiosClient>);
    get.mockResolvedValue({ status: 200 });
    search.mockResolvedValue({ headers: {}, data: { status: 'OK' } });
    findExpiringSession.mockResolvedValue({ jwt: CURRENT });
    replaceToken.mockResolvedValue(true);
    isLeader.mockResolvedValue(true);
    cron = new FlightTokenRefreshCron(
      {
        findExpiringSession,
        replaceToken,
      } as unknown as FlightApiSessionService,
      { search } as unknown as FlightsService,
      { isLeader } as unknown as ChartCronLeaderService,
      {
        get: () => 'machineid=m1; jwt=stale',
      } as unknown as ConfigService,
    );
  });

  afterEach(() => jest.restoreAllMocks());

  it('does nothing when no token expires within a minute', async () => {
    findExpiringSession.mockResolvedValue(null);
    await cron.handleTick();
    expect(findExpiringSession).toHaveBeenCalledWith(60_000);
    expect(get).not.toHaveBeenCalled();
    expect(search).not.toHaveBeenCalled();
  });

  it('calls UserDetail, then searches DEL-BOM and stores the renewed token', async () => {
    search.mockResolvedValue({
      headers: {},
      data: { content: JSON.stringify({ Token: RENEWED }) },
    });
    await cron.handleTick();

    expect(get).toHaveBeenCalledWith(
      'https://tripmgt.in/admin_edit/data.aspx',
      expect.objectContaining({
        params: { Action: 'UserDetail', Data1: 'user-1' },
        headers: expect.objectContaining({
          cookie: `machineid=m1; jwt=${CURRENT}`,
        }) as unknown,
      }),
    );
    expect(get.mock.invocationCallOrder[0]).toBeLessThan(
      search.mock.invocationCallOrder[0],
    );
    const [from, to, date, token] = search.mock.calls[0] as string[];
    expect([from, to, token]).toEqual(['DEL', 'BOM', CURRENT]);
    expect(new Date(date).getTime()).toBeGreaterThan(Date.now());
    expect(replaceToken).toHaveBeenCalledWith(
      CURRENT,
      RENEWED,
      new Date((now + 1850) * 1000),
    );
  });

  it('reads a token from headers even when UserDetail fails', async () => {
    get.mockRejectedValue(new Error('down'));
    search.mockResolvedValue({
      headers: new AxiosHeaders({ 'set-cookie': [`jwt=${RENEWED}; path=/`] }),
      data: '',
    });
    await cron.handleTick();
    expect(replaceToken).toHaveBeenCalledTimes(1);
  });

  it('ignores echoed or foreign tokens and tries each token once', async () => {
    search.mockResolvedValue({
      headers: {},
      data: [CURRENT, jwt(now + 1850, 'someone-else')],
    });
    await cron.handleTick();
    await cron.handleTick();
    expect(search).toHaveBeenCalledTimes(1);
    expect(replaceToken).not.toHaveBeenCalled();
  });
});
