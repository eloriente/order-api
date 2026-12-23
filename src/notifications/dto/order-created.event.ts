import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  Equals,
  IsArray,
  IsDefined,
  IsInt,
  IsMongoId,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

export class OrderItemDto {
  @IsMongoId() productId!: string;
  @IsInt() @Min(1) quantity!: number;
  @IsInt() @Min(0) unitPrice!: number;
}

export class OrderDataDto {
  @IsMongoId() orderId!: string;
  @IsMongoId() userId!: string;
  @IsInt() @Min(0) total!: number;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items!: OrderItemDto[];
}

export class OrderCreatedEvent {
  @IsUUID() eventId!: string;
  @Equals(1) version!: number;

  @IsDefined()
  @ValidateNested()
  @Type(() => OrderDataDto)
  data!: OrderDataDto;
}
