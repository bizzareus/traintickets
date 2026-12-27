import { stationAirportRows } from '../../prisma/flight-airport-seed';

describe('station airport seed', () => {
  const byStation = new Map(
    stationAirportRows().map((row) => [row.stationCode, row.airportIata]),
  );

  it('maps Delhi NCR stations to DEL', () => {
    for (const stationCode of ['NDLS', 'DLI', 'NZM', 'GGN', 'GZB', 'FDB']) {
      expect(byStation.get(stationCode)).toBe('DEL');
    }
  });

  it('maps classic Mumbai stations to BOM', () => {
    for (const stationCode of ['MMCT', 'BCT', 'CSMT', 'LTT', 'BDTS']) {
      expect(byStation.get(stationCode)).toBe('BOM');
    }
  });
});
