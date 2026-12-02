import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ timestamps: true })
export class Product {
  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ required: true, unique: true, trim: true, uppercase: true })
  sku!: string;

  // Precio en céntimos (1999 = 19,99 €) para evitar errores de coma flotante
  @Prop({ required: true, min: 0, validate: Number.isInteger })
  price!: number;

  @Prop({ default: 0, min: 0, validate: Number.isInteger })
  stock!: number;
}

export type ProductDocument = HydratedDocument<Product>;
export const ProductSchema = SchemaFactory.createForClass(Product);

ProductSchema.index({ createdAt: -1, _id: -1 });
