import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { FindProductsQueryDto } from './dto/find-products-query.dto';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

// El controller solo delega en el service: se prueba con el service simulado.
describe('ProductsController', () => {
  let controller: ProductsController;

  const productsService = {
    showProducts: jest.fn(),
    showProductById: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  const id = new Types.ObjectId();
  const product = { _id: id, name: 'Teclado', sku: 'KB-001', price: 4999 };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProductsController],
      providers: [{ provide: ProductsService, useValue: productsService }],
    }).compile();

    controller = module.get<ProductsController>(ProductsController);
  });

  it('showProducts passes the query to the service', async () => {
    const query = new FindProductsQueryDto();
    const page = {
      data: [product],
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    };
    productsService.showProducts.mockResolvedValue(page);

    await expect(controller.showProducts(query)).resolves.toEqual(page);
    expect(productsService.showProducts).toHaveBeenCalledWith(query);
  });

  it('showProduct passes the id to the service', async () => {
    productsService.showProductById.mockResolvedValue(product);

    await expect(controller.showProduct(id)).resolves.toEqual(product);
    expect(productsService.showProductById).toHaveBeenCalledWith(id);
  });

  it('create passes the DTO to the service', async () => {
    const dto = { name: 'Teclado', sku: 'kb-001', price: 4999 };
    productsService.create.mockResolvedValue(product);

    await expect(controller.create(dto)).resolves.toEqual(product);
    expect(productsService.create).toHaveBeenCalledWith(dto);
  });

  it('update passes the id and DTO to the service', async () => {
    const dto = { price: 2500 };
    productsService.update.mockResolvedValue({ ...product, ...dto });

    await controller.update(id, dto);
    expect(productsService.update).toHaveBeenCalledWith(id, dto);
  });

  it('remove passes the id to the service', async () => {
    productsService.remove.mockResolvedValue(undefined);

    await expect(controller.remove(id)).resolves.toBeUndefined();
    expect(productsService.remove).toHaveBeenCalledWith(id);
  });
});
