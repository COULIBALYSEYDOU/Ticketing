import { IsOptional, IsUUID } from "class-validator";

export class AssignMaintenanceDto {
  @IsOptional()
  @IsUUID()
  assignedUserId?: string;
}
