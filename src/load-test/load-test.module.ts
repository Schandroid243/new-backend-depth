import { Module } from '@nestjs/common';
import { LoadTestController } from './load-test.controller.js';

@Module({
  controllers: [LoadTestController]
})
export class LoadTestModule {}
