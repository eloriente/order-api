import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { InjectModel } from '@nestjs/mongoose';
import { Product, ProductDocument } from './schemas/product.schema';
import { Model, QueryFilter, Types } from 'mongoose';
import { Paginated } from '../common/interfaces/paginated.interface';
import { FindProductsQueryDto } from './dto/find-products-query.dto';
import { escapeRegex } from '../common/utils/escape-regex';
import { CacheService } from '../cache/services/cache.service';

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name) private readonly productModel: Model<Product>,
    private readonly cache: CacheService,
  ) {}

  private readonly LIST_VERSION_KEY = 'products:list:version';

  private productKey(id: Types.ObjectId | string): string {
    return `product:${id.toString()}`;
  }

  private async productListKey(query: FindProductsQueryDto): Promise<string> {
    const version = (await this.cache.get<number>(this.LIST_VERSION_KEY)) ?? 0;
    const { page, limit, name, minPrice, maxPrice } = query;
    return `products:list:v${version}:${JSON.stringify([page, limit, name, minPrice, maxPrice])}`;
  }

  private async invalidate(id: Types.ObjectId | string): Promise<void> {
    await this.cache.del(this.productKey(id));
    await this.cache.incr(this.LIST_VERSION_KEY);
  }

  async showProducts(
    query: FindProductsQueryDto,
  ): Promise<Paginated<ProductDocument>> {
    const { page, limit, name, minPrice, maxPrice } = query;
    const key = await this.productListKey(query);
    const cached = await this.cache.get<Paginated<ProductDocument>>(key);
    if (cached) return cached;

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

    const result = {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };

    await this.cache.set(key, result);
    return result;
  }

  async showProductById(id: Types.ObjectId): Promise<ProductDocument> {
    const productCached = await this.cache.get<ProductDocument>(
      this.productKey(id),
    );
    if (productCached) return productCached;
    const product = await this.productModel.findById(id).exec();

    if (!product)
      throw new NotFoundException(`Product ${id.toHexString()} not found`);

    await this.cache.set(this.productKey(id), product);
    return product;
  }

  async findByIds(ids: string[]): Promise<ProductDocument[]> {
    return this.productModel.find({ _id: { $in: ids } }).exec();
  }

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

    const decrement = result.modifiedCount === 1;

    if (decrement) await this.invalidate(id);

    return decrement;
  }

  async incrementStock(
    id: Types.ObjectId | string,
    quantity: number,
  ): Promise<void> {
    await this.productModel
      .updateOne({ _id: id }, { $inc: { stock: quantity } })
      .exec();
    await this.invalidate(id);
  }

  async create(dto: CreateProductDto): Promise<ProductDocument> {
    const product = await this.productModel.create(dto);
    await this.cache.incr(this.LIST_VERSION_KEY);
    return product;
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
    await this.invalidate(id);
    return product;
  }

  async remove(id: Types.ObjectId): Promise<void> {
    const result = await this.productModel.findByIdAndDelete(id).exec();
    if (!result)
      throw new NotFoundException(`Product ${id.toHexString()} not found`);
    await this.invalidate(id);
  }
}
