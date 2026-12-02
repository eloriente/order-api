import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { InjectModel } from '@nestjs/mongoose';
import { Product, ProductDocument } from './schemas/product.schema';
import { Model, QueryFilter, Types } from 'mongoose';
import { Paginated } from '../common/interfaces/paginated.interface';
import { FindProductsQueryDto } from './dto/find-products-query.dto';
import { escapeRegex } from '../common/utils/escape-regex';

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name) private readonly productModel: Model<Product>,
  ) {}

  async showProducts(
    query: FindProductsQueryDto,
  ): Promise<Paginated<ProductDocument>> {
    const { page, limit, name, minPrice, maxPrice } = query;

    const filter: QueryFilter<Product> = {};
    if (name) {
      filter.name = { $regex: escapeRegex(name), $options: 'i' };
    }
    if (minPrice !== undefined || maxPrice !== undefined) {
      const price: { $gte?: number; $lte?: number } = {};
      if (minPrice !== undefined) price.$gte = minPrice;
      if (maxPrice !== undefined) price.$lte = maxPrice;
      filter.price = price;
    }

    const [data, total] = await Promise.all([
      this.productModel
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.productModel.countDocuments(filter).exec(),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async showProductById(id: Types.ObjectId): Promise<ProductDocument> {
    const product = await this.productModel.findById(id).exec();
    if (!product) {
      throw new NotFoundException(`Product ${id.toHexString()} not found`);
    } else {
      return product;
    }
  }

  // ---- Usados por OrdersService (el stock es responsabilidad de products) ----

  async findByIds(ids: string[]): Promise<ProductDocument[]> {
    return this.productModel.find({ _id: { $in: ids } }).exec();
  }

  /** Descuenta `quantity` solo si hay stock suficiente. false si no lo había. */
  async decrementStock(
    id: Types.ObjectId | string,
    quantity: number,
  ): Promise<boolean> {
    const result = await this.productModel
      .updateOne(
        { _id: id, stock: { $gte: quantity } },
        { $inc: { stock: -quantity } },
      )
      .exec();

    return result.modifiedCount === 1;
  }

  /** Devuelve stock: compensación si falla un pedido y cancelaciones. */
  async incrementStock(
    id: Types.ObjectId | string,
    quantity: number,
  ): Promise<void> {
    await this.productModel
      .updateOne({ _id: id }, { $inc: { stock: quantity } })
      .exec();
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
