const { loadConfig, z } = require('../src');

describe('loadConfig', () => {
  const base = { SERVICE_NAME: 'svc', PORT: '4001' };
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it('coerces types and applies defaults', () => {
    const cfg = loadConfig({}, { envFile: false, env: base });
    expect(cfg.PORT).toBe(4001);
    expect(cfg.LOG_LEVEL).toBe('info');
    expect(Object.isFrozen(cfg)).toBe(true);
  });

  it('fails fast when a required variable is missing', () => {
    expect(() =>
      loadConfig({ DATABASE_URL: z.string().url() }, { envFile: false, env: base })
    ).toThrow('Invalid configuration');
  });
});