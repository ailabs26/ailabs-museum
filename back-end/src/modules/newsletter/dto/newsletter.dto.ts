import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Equals, IsBoolean, IsEmail, IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import type { NewsletterLocale } from '../entities/newsletter-subscriber.entity';

const trimLower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

/** Khách đăng ký nhận bản tin hiện vật mới (public, rate-limit bucket `newsletter`). */
export class SubscribeNewsletterDto {
  @ApiProperty({ example: 'khach@example.com' })
  @Transform(trimLower)
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(254)
  email!: string;

  @ApiProperty({ enum: ['vi', 'en'], required: false, description: 'Ngôn ngữ email; mặc định vi' })
  @IsOptional()
  @IsIn(['vi', 'en'])
  locale?: NewsletterLocale;

  @ApiProperty({ description: 'Khách đã tích ô đồng ý nhận tin (bắt buộc true)' })
  @IsBoolean()
  @Equals(true, { message: 'Cần đồng ý nhận tin' })
  consent!: boolean;

  @ApiProperty({ required: false, description: 'Honeypot: người thật để trống; có giá trị → bỏ qua yêu cầu' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}

/** Token trong link xác nhận / hủy đăng ký (base64url 43 ký tự). */
export class NewsletterTokenDto {
  @ApiProperty()
  @IsString()
  @Length(20, 64)
  token!: string;
}

export interface NewsletterStats {
  activeSubscribers: number;
  pendingSubscribers: number;
  /** Hiện vật công khai chưa vào bản tin nào. */
  newExhibits: number;
  /** `false` khi chưa cấu hình SMTP (mail chỉ in ra log). */
  mailLive: boolean;
}

export interface DigestResult {
  exhibits: number;
  recipients: number;
  failed: number;
}
