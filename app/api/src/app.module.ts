import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { HealthModule } from './health/health.module';
import { ConfigModule } from '@nestjs/config';
import { validate } from './config/env.validation';
import { PrismaModule } from './prisma/prisma.module';
import { ProgramsModule } from './programs/programs.module';
import { ChecklistModule } from './checklist/checklist.module';
import { ProfileModule } from './profile/profile.module';
import { MatchingModule } from './matching/matching.module';
import { AuthModule } from './auth/auth.module';
import { MeModule } from './me/me.module';
import { TimelineModule } from './timeline/timeline.module';

@Module({
  imports: [
    HealthModule,
    PrismaModule,
    ProgramsModule,
    ChecklistModule,
    TimelineModule,
    ProfileModule,
    MatchingModule,
    AuthModule,
    MeModule,
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validate,
    }),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
