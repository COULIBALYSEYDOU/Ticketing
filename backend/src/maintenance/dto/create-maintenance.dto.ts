import { MaintenanceStatus, MaintenanceType } from "@prisma/client";
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, MaxLength, IsNotEmpty } from "class-validator";

export class CreateMaintenanceDto {
  @IsEnum(MaintenanceType)
  type!: MaintenanceType;

  @IsOptional()
  @IsEnum(MaintenanceStatus)
  status?: MaintenanceStatus;

  @IsDateString()
  scheduledAt!: string;

  @IsString()
  @IsNotEmpty()
  clientId!: string;

  @IsOptional()
  @IsString()
  equipmentId?: string;

  @IsOptional()
  @IsUUID()
  assignedUserId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reportPdfUrl?: string;
}
