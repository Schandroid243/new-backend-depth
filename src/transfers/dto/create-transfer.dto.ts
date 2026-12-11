import {
  IsNotEmpty,
  IsNumberString,
  IsUUID,
  Matches,
} from 'class-validator';

export class CreateTransferDto {
    @IsUUID()
    fromId!: string;

    @IsUUID()
    toId!: string;

    @IsNotEmpty()
    @IsNumberString()
    @Matches(/^(?:0|[1-9]\d{0,14})(?:\. \d{1,4})?$/)
    amount!: string;
}