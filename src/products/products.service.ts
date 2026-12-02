import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { InjectModel } from '@nestjs/mongoose';
import { Product, ProductDocument } from './schemas/product.schema';
import { Model, Types } from 'mongoose';

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name) private readonly productModel: Model<Product>,
  ) {}

  async showProducts(): Promise<ProductDocument[]> {
    return this.productModel.find().exec();
  }

  async showProductById(id: Types.ObjectId): Promise<ProductDocument> {
    const product = await this.productModel.findById(id).exec();
    if (!product) {
      throw new NotFoundException(`Product ${id.toHexString()} not found`);
    } else {
      return product;
    }
  }

  async create(dto: CreateProductDto): Promise<ProductDocument> {
    return this.productModel.create(dto);
  }

  async update(
    id: Types.ObjectId,
    dto: UpdateProductDto,
  ): Promise<ProductDocument> {
    const product = await this.productModel
      .findByIdAndUpdate(id, dto, { new: true, runValidators: true })
      .exec();
    if (!product)
      throw new NotFoundException(`Product ${id.toHexString()} not found`);
    return product;
  }

  async remove(id: Types.ObjectId): Promise<void> {
    const result = await this.productModel.findByIdAndDelete(id).exec();
    if (!result)
      throw new NotFoundException(`Product ${id.toHexString()} not found`);
  }
}
