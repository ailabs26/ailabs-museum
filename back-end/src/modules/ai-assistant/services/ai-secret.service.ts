import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { openSecret, sealSecret } from '../../../common/security/secret-box';

/** Mã hóa/giải mã API key nhà cung cấp LLM bằng `AI_SECRET_KEY` (hoặc `TOTP_ENCRYPTION_KEY`). */
@Injectable()
export class AiSecretService {
  private readonly key: string;

  constructor(config: ConfigService) {
    this.key = config.getOrThrow<string>('ai.secretKey');
  }

  seal(plain: string): string {
    return sealSecret(plain, this.key);
  }

  open(sealed: string): string {
    return openSecret(sealed, this.key);
  }
}
