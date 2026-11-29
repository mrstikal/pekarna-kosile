import { HttpException, HttpStatus } from '@nestjs/common';

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface RuleViolation {
  code: string;
  message: string;
  productId?: string;
}

export class AppError extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: string,
    readonly appMessage: string,
    readonly appDetails?: unknown,
  ) {
    super({ code, message: appMessage, details: appDetails }, status);
  }

  static validation(issues: ValidationIssue[]): AppError {
    return new AppError(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Zadané údaje nejsou platné.', issues);
  }

  static unauthenticated(): AppError {
    return new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Přihlaste se prosím.');
  }

  static invalidCredentials(): AppError {
    return new AppError(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Nesprávný e-mail nebo heslo.');
  }

  static forbidden(): AppError {
    return new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'K této akci nemáte oprávnění.');
  }

  static notFound(what: string): AppError {
    return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${what} nebyl nalezen.`);
  }

  static conflict(code: string, message: string): AppError {
    return new AppError(HttpStatus.CONFLICT, code, message);
  }

  static notAvailable(items: unknown): AppError {
    return new AppError(
      HttpStatus.CONFLICT,
      'NOT_AVAILABLE',
      'Některé položky už nejsou v požadovaném množství k dispozici.',
      items,
    );
  }

  static ruleViolation(violations: RuleViolation[]): AppError {
    return new AppError(
      HttpStatus.UNPROCESSABLE_ENTITY,
      'RULE_VIOLATION',
      violations[0]?.message ?? 'Pravidlo nebylo dodrženo.',
      violations,
    );
  }

  static rateLimited(): AppError {
    return new AppError(
      HttpStatus.TOO_MANY_REQUESTS,
      'RATE_LIMITED',
      'Příliš mnoho pokusů. Zkuste to prosím za chvíli.',
    );
  }

  static unsupportedMediaType(): AppError {
    return new AppError(
      HttpStatus.UNSUPPORTED_MEDIA_TYPE,
      'UNSUPPORTED_MEDIA_TYPE',
      'Požadavek musí být ve formátu JSON.',
    );
  }
}
