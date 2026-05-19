import { Global, Module, forwardRef } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { MailController } from "./mail.controller";
import { MailService } from "./mail.service";

@Global()
@Module({
  // forwardRef pour eviter toute dependance circulaire potentielle si AuthModule
  // venait a utiliser MailService a l avenir (ex. envoi d email de bienvenue).
  imports: [forwardRef(() => AuthModule)],
  controllers: [MailController],
  providers: [MailService],
  exports: [MailService]
})
export class MailModule {}
