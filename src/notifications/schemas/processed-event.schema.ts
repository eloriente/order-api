import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema()
export class ProcessedEvent {
  @Prop({ required: true, unique: true })
  eventId!: string;

  @Prop({ type: Date, default: Date.now, expires: 60 * 60 * 24 * 7 })
  processedAt!: Date;
}

export const ProcessedEventSchema =
  SchemaFactory.createForClass(ProcessedEvent);
