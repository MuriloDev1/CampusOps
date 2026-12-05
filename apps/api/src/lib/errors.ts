import { Prisma } from '@prisma/client';
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler(
    (error: FastifyError | Error, request: FastifyRequest, reply: FastifyReply) => {
      if (error instanceof ZodError) {
        return reply.status(400).send({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Dados inválidos na requisição.',
            details: error.issues.map((issue) => ({
              path: issue.path.join('.'),
              message: issue.message,
            })),
          },
        });
      }

      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({
          error: {
            code: error.code,
            message: error.message,
            ...(error.details !== undefined ? { details: error.details } : {}),
          },
        });
      }

      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025') {
          return reply.status(404).send({
            error: {
              code: 'NOT_FOUND',
              message: 'Registro não encontrado.',
            },
          });
        }
        if (error.code === 'P2002') {
          return reply.status(409).send({
            error: {
              code: 'CONFLICT',
              message: 'Já existe um registro com os mesmos dados únicos.',
            },
          });
        }
        if (error.code === 'P2003') {
          return reply.status(400).send({
            error: {
              code: 'INVALID_REFERENCE',
              message: 'Referência inválida para recurso relacionado.',
            },
          });
        }
      }

      const statusCode =
        'statusCode' in error && typeof error.statusCode === 'number' && error.statusCode >= 400
          ? error.statusCode
          : 500;

      if (statusCode >= 500) {
        request.log.error({ err: error }, 'Erro interno não tratado na API');
      }

      return reply.status(statusCode).send({
        error: {
          code: statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR',
          message:
            statusCode >= 500
              ? 'Erro interno no servidor.'
              : error.message || 'Erro ao processar a requisição.',
        },
      });
    },
  );
}
