import { Test, TestingModule } from '@nestjs/testing';
import { HealthCheckService, MongooseHealthIndicator } from '@nestjs/terminus';
import { IS_PUBLIC_KEY } from '../../auth/decorators/public.decorator';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  const health = { check: jest.fn() };
  const mongoose = { pingCheck: jest.fn() };

  let controller: HealthController;

  beforeEach(async () => {
    jest.resetAllMocks();
    health.check.mockImplementation((checks: Array<() => unknown>) =>
      Promise.all(checks.map((check) => check())),
    );

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: HealthCheckService, useValue: health },
        { provide: MongooseHealthIndicator, useValue: mongoose },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('is public', () => {
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, HealthController)).toBe(true);
  });

  it('liveness does not depend on any service', async () => {
    await controller.live();

    expect(health.check).toHaveBeenCalledWith([]);
    expect(mongoose.pingCheck).not.toHaveBeenCalled();
  });

  it('readiness pings MongoDB with a timeout', async () => {
    await controller.ready();

    expect(mongoose.pingCheck).toHaveBeenCalledWith('mongodb', {
      timeout: 1500,
    });
  });
});
