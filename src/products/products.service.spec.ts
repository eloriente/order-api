import { NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { CreateProductDto } from './dto/create-product.dto';
import { FindProductsQueryDto } from './dto/find-products-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';
import { Product } from './schemas/product.schema';

// Las queries de Mongoose (find, findById...) devuelven un objeto con .exec().
// Este helper simula esa forma: model.findById(id).exec() -> Promise<value>
const execResult = <T>(value: T) => ({
  exec: jest.fn().mockResolvedValue(value),
});

// Simula model.find(filter).sort().skip().limit().exec():
// cada método devuelve la misma cadena y solo exec resuelve el resultado.
const findChain = <T>(value: T[]) => {
  const chain = {
    sort: jest.fn(),
    skip: jest.fn(),
    limit: jest.fn(),
    exec: jest.fn().mockResolvedValue(value),
  };
  chain.sort.mockReturnValue(chain);
  chain.skip.mockReturnValue(chain);
  chain.limit.mockReturnValue(chain);
  return chain;
};

const buildQuery = (values: Partial<FindProductsQueryDto> = {}) =>
  Object.assign(new FindProductsQueryDto(), values);

describe('ProductsService', () => {
  let service: ProductsService;

  // Modelo falso: solo los métodos que usa el service, sin tocar Mongo.
  const productModel = {
    find: jest.fn(),
    countDocuments: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    findByIdAndUpdate: jest.fn(),
    findByIdAndDelete: jest.fn(),
    updateOne: jest.fn(),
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
    // Por defecto: una página con un producto y total 1
    const mockList = (data: unknown[] = [product], total = data.length) => {
      const chain = findChain(data);
      productModel.find.mockReturnValue(chain);
      productModel.countDocuments.mockReturnValue(execResult(total));
      return chain;
    };

    it('returns a paginated response with defaults (page 1, limit 20)', async () => {
      const chain = mockList();

      await expect(service.showProducts(buildQuery())).resolves.toEqual({
        data: [product],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      });
      expect(productModel.find).toHaveBeenCalledWith({});
      expect(chain.skip).toHaveBeenCalledWith(0);
      expect(chain.limit).toHaveBeenCalledWith(20);
    });

    it('skips (page - 1) * limit and computes totalPages from the total', async () => {
      const chain = mockList([product], 41);

      const result = await service.showProducts(
        buildQuery({ page: 3, limit: 20 }),
      );

      expect(chain.skip).toHaveBeenCalledWith(40);
      expect(chain.limit).toHaveBeenCalledWith(20);
      expect(result).toMatchObject({ total: 41, page: 3, totalPages: 3 });
    });

    it('sorts newest first with _id as tiebreaker', async () => {
      const chain = mockList();

      await service.showProducts(buildQuery());

      expect(chain.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    });

    it('returns an empty page when there are no products', async () => {
      mockList([], 0);

      await expect(service.showProducts(buildQuery())).resolves.toMatchObject({
        data: [],
        total: 0,
        totalPages: 0,
      });
    });

    it('filters by name with a case-insensitive escaped regex', async () => {
      mockList();

      await service.showProducts(buildQuery({ name: 'C++ (pro)' }));

      const filter = { name: { $regex: 'C\\+\\+ \\(pro\\)', $options: 'i' } };
      expect(productModel.find).toHaveBeenCalledWith(filter);
      expect(productModel.countDocuments).toHaveBeenCalledWith(filter);
    });

    it.each([
      ['only minPrice', { minPrice: 1000 }, { $gte: 1000 }],
      ['only maxPrice', { maxPrice: 5000 }, { $lte: 5000 }],
      ['both', { minPrice: 1000, maxPrice: 5000 }, { $gte: 1000, $lte: 5000 }],
      ['minPrice = 0', { minPrice: 0 }, { $gte: 0 }],
    ])('filters by price range (%s)', async (_label, values, price) => {
      mockList();

      await service.showProducts(buildQuery(values));

      expect(productModel.find).toHaveBeenCalledWith({ price });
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

  describe('findByIds', () => {
    it('loads all the given products with a single $in query', async () => {
      productModel.find.mockReturnValue(execResult([product]));

      await expect(service.findByIds([id.toHexString()])).resolves.toEqual([
        product,
      ]);
      expect(productModel.find).toHaveBeenCalledWith({
        _id: { $in: [id.toHexString()] },
      });
    });
  });

  describe('decrementStock', () => {
    it('uses a single conditional update: { _id, stock: { $gte: qty } } + $inc -qty', async () => {
      productModel.updateOne.mockReturnValue(execResult({ modifiedCount: 1 }));

      await service.decrementStock(id, 3);

      expect(productModel.updateOne).toHaveBeenCalledTimes(1);
      expect(productModel.updateOne).toHaveBeenCalledWith(
        { _id: id, stock: { $gte: 3 } },
        { $inc: { stock: -3 } },
      );
    });

    it('returns true when the product was modified', async () => {
      productModel.updateOne.mockReturnValue(execResult({ modifiedCount: 1 }));

      await expect(service.decrementStock(id, 3)).resolves.toBe(true);
    });

    it('returns false when there was not enough stock (modifiedCount 0)', async () => {
      productModel.updateOne.mockReturnValue(execResult({ modifiedCount: 0 }));

      await expect(service.decrementStock(id, 3)).resolves.toBe(false);
    });
  });

  describe('incrementStock', () => {
    it('increments the stock with $inc and no stock condition', async () => {
      productModel.updateOne.mockReturnValue(
        execResult({ matchedCount: 1, modifiedCount: 1 }),
      );

      await expect(service.incrementStock(id, 3)).resolves.toBeUndefined();

      // Solo _id: devolver stock no puede depender del stock actual
      expect(productModel.updateOne).toHaveBeenCalledWith(
        { _id: id },
        { $inc: { stock: 3 } },
      );
    });
  });
});
