import { IsDateString } from "class-validator";

export class RenewContractDto {
  @IsDateString()
  validFrom!: string;

  @IsDateString()
  validTo!: string;
}
