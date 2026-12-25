import { Module } from '@nestjs/common';
import { SorankController } from './sorank.controller';
import { SorankService } from './sorank.service';

@Module({
  controllers: [SorankController],
  providers: [SorankService],
})
export class SorankModule {}
