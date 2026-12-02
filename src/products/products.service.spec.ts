import { NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';
import { Product } from './schemas/product.schema';

// Las queries de Mongoose (find, findById...) devuelven un objeto con .exec().
// Este helper simula esa forma: model.findById(id).exec() -> Promise<value>
const execResult = <T>(value: T) => ({
  exec: jest.fn().mockResolvedValue(value),
});

describe('ProductsService', () => {
  let service: ProductsService;

  // Modelo falso: solo los métodos que usa el service, sin tocar Mongo.
  const productModel = {
    find: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    findByIdAndUpdate: jest.fn(),
    findByIdAndDelete: jest.fn(),
  };

  const id = new Types.ObjectId();
  const product = {
    _id: id,
    name: 'Teclado',
    sku: 'KB-001',
    price: 4999,
    stock: 10,
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        // Mismo token que usa @InjectModel(Product.name)
        { provide: getModelToken(Product.name), useValue: productModel },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
  });

  describe('showProducts', () => {
    it('returns all products', async () => {
      productModel.find.mockReturnValue(execResult([product]));

      await expect(service.showProducts()).resolves.toEqual([product]);
      expect(productModel.find).toHaveBeenCalledWith();
    });

    it('returns an empty list when there are no products', async () => {
      productModel.find.mockReturnValue(execResult([]));

      await expect(service.showProducts()).resolves.toEqual([]);
    });
  });

  describe('showProductById', () => {
    it('returns the product when it exists', async () => {
      productModel.findById.mockReturnValue(execResult(product));

      await expect(service.showProductById(id)).resolves.toEqual(product);
      expect(productModel.findById).toHaveBeenCalledWith(id);
    });

    it('throws NotFoundException when it does not exist', async () => {
      productModel.findById.mockReturnValue(execResult(null));

      await expect(service.showProductById(id)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('create', () => {
    it('creates the product with the DTO data', async () => {
      const dto: CreateProductDto = {
        name: 'Teclado',
        sku: 'kb-001',
        price: 4999,
      };
      productModel.create.mockResolvedValue(product);

      await expect(service.create(dto)).resolves.toEqual(product);
      expect(productModel.create).toHaveBeenCalledWith(dto);
    });

    it('propagates database errors (e.g. duplicate SKU)', async () => {
      const duplicateKey = Object.assign(new Error('E11000 duplicate key'), {
        code: 11000,
      });
      productModel.create.mockRejectedValue(duplicateKey);

      await expect(
        service.create({ name: 'Teclado', sku: 'KB-001', price: 4999 }),
      ).rejects.toMatchObject({ code: 11000 });
    });
  });

  describe('update', () => {
    const dto: UpdateProductDto = { price: 2500 };

    it('returns the updated product', async () => {
      const updated = { ...product, price: 2500 };
      productModel.findByIdAndUpdate.mockReturnValue(execResult(updated));

      await expect(service.update(id, dto)).resolves.toEqual(updated);
    });

    it('asks Mongoose for the new document and to run schema validators', async () => {
      productModel.findByIdAndUpdate.mockReturnValue(execResult(product));

      await service.update(id, dto);

      expect(productModel.findByIdAndUpdate).toHaveBeenCalledWith(id, dto, {
        new: true,
        runValidators: true,
      });
    });

    it('throws NotFoundException when it does not exist', async () => {
      productModel.findByIdAndUpdate.mockReturnValue(execResult(null));

      await expect(service.update(id, dto)).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('deletes the product', async () => {
      productModel.findByIdAndDelete.mockReturnValue(execResult(product));

      await expect(service.remove(id)).resolves.toBeUndefined();
      expect(productModel.findByIdAndDelete).toHaveBeenCalledWith(id);
    });

    it('throws NotFoundException when it does not exist', async () => {
      productModel.findByIdAndDelete.mockReturnValue(execResult(null));

      await expect(service.remove(id)).rejects.toThrow(NotFoundException);
    });
  });
});
