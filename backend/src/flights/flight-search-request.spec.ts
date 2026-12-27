import {
  buildFlightSearchRequest,
  cacheKeyDate,
} from './flight-search-request';

describe('buildFlightSearchRequest', () => {
  it('builds the trip-management body for DEL to CCU on 2026-12-30', () => {
    const body = buildFlightSearchRequest('DEL', 'CCU', '2026-12-30', 'req-1');
    expect(body.VendorID).toBe(11);
    expect(body.ServerID).toBe(1);
    expect(body.IsTest).toBe(false);
    expect(body.IsDirect).toBe(true);
    expect(body.Segment).toEqual([]);
    expect(body.RequestId).toBe('req-1');
    expect(body.FlightKey).toBe('DEL_CCU_30122026');
    expect(body.CacheKey).toBe('DEL_CCU_30-Dec-2026_0');
    expect(body.Base.FlightSearchDetails).toEqual([
      { BeginDate: '2026-12-30', Origin: 'DEL', Destination: 'CCU' },
    ]);
    expect(body.Base.Adults).toBe(1);
    expect(body.Base.Cabin).toBe(0);
    expect(body.Base.TripType).toBe(0);
    expect(body.Base.EngineID).toEqual([1]);
    expect(body.Base.FaresIndicatior).toEqual([12]);
    expect(body.Base.Authentication).toEqual({
      Password: '#Password#',
      UserName: '#UserName#',
      IpAddress: '#IpAddress#',
    });
    expect(body.Data).toBe(JSON.stringify(body.Base));
  });

  it('formats the cache-key month in UTC English', () => {
    expect(cacheKeyDate('2026-12-30')).toBe('30-Dec-2026');
    expect(cacheKeyDate('2027-01-04')).toBe('04-Jan-2027');
  });
});
