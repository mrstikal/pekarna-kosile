import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { AppError } from './errors';

interface ErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof AppError) {
      response.status(exception.getStatus()).json(this.body(exception.code, exception.appMessage, exception.appDetails));
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code = status === HttpStatus.NOT_FOUND ? 'NOT_FOUND' : `HTTP_${status}`;
      const message =
        status === HttpStatus.NOT_FOUND ? 'Požadovaný zdroj nebyl nalezen.' : exception.message || 'Nastala chyba.';
      response.status(status).json(this.body(code, message));
      return;
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    response
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json(this.body('INTERNAL', 'Nastala neočekávaná chyba.'));
  }

  private body(code: string, message: string, details?: unknown): ErrorBody {
    const error: ErrorBody['error'] = { code, message };
    if (details !== undefined) {
      error.details = details;
    }
    return { error };
  }
}
