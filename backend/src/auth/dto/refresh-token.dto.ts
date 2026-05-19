import { IsNotEmpty, IsString, MinLength } from "class-validator";

export class RefreshTokenDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(32)
  refreshToken!: string;
}
