import { Body, Controller, Post } from '@nestjs/common';
import { CreateTransferDto } from './dto/create-transfer.dto.js';
import { TransfersService } from './transfers.service.js';

@Controller('transfers')
export class TransfersController {
    constructor(private readonly transfersService: TransfersService) {}

    @Post()
    create(@Body() dto: CreateTransferDto) {
        return this.transfersService.transfer(dto);
    }
}
