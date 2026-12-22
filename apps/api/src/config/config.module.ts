import { Global, Module } from '@nestjs/common';

import { loadEnv, type Env } from './env.js';

export const APP_CONFIG = Symbol('APP_CONFIG');
export type AppConfig = Readonly<Env>;

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: (): AppConfig => Object.freeze(loadEnv()) }],
  exports: [APP_CONFIG],
})
export class ConfigModule {}
