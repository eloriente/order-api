import {
  ArgumentsHost,
  BadRequestException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Error as MongooseError, mongo } from 'mongoose';
import { AllExceptionsFilter } from './all-exceptions.filter';

// ArgumentsHost falso: el filtro solo usa switchToHttp() -> request/response.
const createHost = (url = '/products/123', method = 'GET') => {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ url, method }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
};

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  beforeEach(() => {
    // Silencia el log de los 500 en la salida de los tests
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('keeps status and message of Nest HTTP exceptions', () => {
    const { host, status, json } = createHost();

    filter.catch(new NotFoundException('Product 123 not found'), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 404,
        error: 'Not Found',
        message: 'Product 123 not found',
        path: '/products/123',
      }),
    );
  });

  it('keeps the list of messages from ValidationPipe errors', () => {
    const { host, json } = createHost();
    const messages = ['price must be an integer number'];

    filter.catch(new BadRequestException(messages), host);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400, message: messages }),
    );
  });

  it('returns a generic 500 for unknown errors and logs the details', () => {
    const { host, status, json } = createHost();
    const logError = jest.spyOn(Logger.prototype, 'error');

    filter.catch(new Error('connection string with password leaked'), host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        error: 'Internal Server Error',
        message: 'Internal server error',
      }),
    );
    expect(logError).toHaveBeenCalled();
  });

  it('adds an ISO timestamp', () => {
    const { host, json } = createHost();

    filter.catch(new NotFoundException(), host);

    const [[body]] = json.mock.calls as [[{ timestamp: string }]];
    expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
  });

  describe('MongoDB / Mongoose errors (no database involved)', () => {
    const duplicateKey = (keyValue?: Record<string, unknown>) =>
      Object.assign(new mongo.MongoServerError({ message: 'E11000' }), {
        code: 11000,
        keyValue,
      });

    it('maps duplicate key errors to 409 with the field and value', () => {
      const { host, status, json } = createHost('/products', 'POST');

      filter.catch(duplicateKey({ sku: 'KB-001' }), host);

      expect(status).toHaveBeenCalledWith(409);
      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 409,
          error: 'Conflict',
          message: "sku 'KB-001' already exists",
        }),
      );
    });

    it('uses a generic message when keyValue is missing', () => {
      const { host, json } = createHost('/products', 'POST');

      filter.catch(duplicateKey(), host);

      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 409, message: 'Duplicate key' }),
      );
    });

    it('does not treat other MongoServerError codes as 409', () => {
      const { host, status } = createHost();
      const other = Object.assign(
        new mongo.MongoServerError({ message: 'boom' }),
        { code: 2 },
      );

      filter.catch(other, host);

      expect(status).toHaveBeenCalledWith(500);
    });

    it('maps Mongoose validation errors to 400 with all messages', () => {
      const { host, json } = createHost('/products/1', 'PATCH');
      const error = new MongooseError.ValidationError();
      error.addError(
        'stock',
        new MongooseError.ValidatorError({
          message: 'stock must be >= 0',
          path: 'stock',
        }),
      );
      error.addError(
        'name',
        new MongooseError.ValidatorError({
          message: 'name is required',
          path: 'name',
        }),
      );

      filter.catch(error, host);

      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 400,
          error: 'Bad Request',
          message: ['stock must be >= 0', 'name is required'],
        }),
      );
    });

    it('maps cast errors to 400 without leaking internal details', () => {
      const { host, json } = createHost();

      filter.catch(
        new MongooseError.CastError('ObjectId', 'hola', '_id'),
        host,
      );

      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 400, message: 'Invalid _id' }),
      );
    });
  });
});
