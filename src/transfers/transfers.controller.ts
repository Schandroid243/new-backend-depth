import { Body, Controller, Post, Headers } from '@nestjs/common';
import { CreateTransferDto } from './dto/create-transfer.dto.js';
import { TransfersService } from './transfers.service.js';

@Controller('transfers')
export class TransfersController {
    constructor(private readonly transfersService: TransfersService) {}

    @Post()
    create(@Body() dto: CreateTransferDto,
           @Headers('idempotency-key') idempotencyKey?: string, ) {
        return this.transfersService.transfer(dto, idempotencyKey);
    }
}
