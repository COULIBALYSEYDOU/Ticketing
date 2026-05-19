import { IsDateString, IsNotEmpty, IsString, MaxLength } from "class-validator";

export class CreateContractDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  contractNumber!: string;

  @IsString()
  @IsNotEmpty()
  clientId!: string;

  @IsDateString()
  validFrom!: string;

  @IsDateString()
  validTo!: string;
}
