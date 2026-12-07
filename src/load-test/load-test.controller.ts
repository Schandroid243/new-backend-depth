import { Controller, Get } from '@nestjs/common';

@Controller('load-test')
export class LoadTestController {
    @Get()
    getLaodTest() {
        return {
            status: 'success',
            message: 'Load test endpoint is working!',
            timestamp: new Date().toISOString(),
            data: {
                id: 1,
                name: 'Backend depth',
                environment: process.env.NODE_ENV || 'development'
            }
        };
    }
}
