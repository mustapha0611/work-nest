import type { Request, RequestHandler } from 'express';
import { HttpError } from '../../lib/http-error.js';
import {
  createTaskSchema,
  taskListQuerySchema,
  taskParamsSchema,
  updateTaskSchema,
} from './tasks.schemas.js';
import { createTask, deleteTask, getTask, listTasks, updateTask } from './tasks.service.js';

export interface TasksController {
  list: RequestHandler;
  create: RequestHandler;
  get: RequestHandler;
  update: RequestHandler;
  remove: RequestHandler;
}

function requireMembership(req: Request): NonNullable<Request['membership']> {
  const membership = req.membership;

  if (!membership) {
    throw new Error('Task route ran without a membership; check the router wiring.');
  }

  return membership;
}

function requireProject(req: Request): NonNullable<Request['project']> {
  const project = req.project;

  if (!project) {
    throw new Error('Task route ran without a project; check the router wiring.');
  }

  return project;
}

function requireUser(req: Request): NonNullable<Request['user']> {
  const user = req.user;

  if (!user) {
    throw new Error('Task route ran without a user; check the router wiring.');
  }

  return user;
}

function parseTaskParams(params: unknown): { taskId: string } {
  const parsed = taskParamsSchema.safeParse(params);

  if (!parsed.success) {
    throw new HttpError(
      400,
      'INVALID_REQUEST',
      'The request parameters are invalid.',
      parsed.error.issues,
    );
  }

  return { taskId: parsed.data.taskId };
}

export function createTasksController(): TasksController {
  const list: RequestHandler = async (req, res) => {
    requireMembership(req);
    const project = requireProject(req);
    const user = requireUser(req);
    const parsed = taskListQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_REQUEST',
        'The request query is invalid.',
        parsed.error.issues,
      );
    }

    const page = await listTasks(project.id, parsed.data, user.id, parsed.data);

    res.status(200).json({ data: { tasks: page.tasks, nextCursor: page.nextCursor } });
  };

  const create: RequestHandler = async (req, res) => {
    requireMembership(req);
    const project = requireProject(req);
    const user = requireUser(req);
    const parsed = createTaskSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_REQUEST',
        'The request body is invalid.',
        parsed.error.issues,
      );
    }

    const task = await createTask(project, parsed.data, user.id);

    res.status(201).json({ data: { task } });
  };

  const get: RequestHandler = async (req, res) => {
    requireMembership(req);
    const project = requireProject(req);
    const { taskId } = parseTaskParams(req.params);

    const task = await getTask(project.id, taskId);

    res.status(200).json({ data: { task } });
  };

  const update: RequestHandler = async (req, res) => {
    requireMembership(req);
    const project = requireProject(req);
    const { taskId } = parseTaskParams(req.params);
    const parsed = updateTaskSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(
        400,
        'INVALID_REQUEST',
        'The request body is invalid.',
        parsed.error.issues,
      );
    }

    const task = await updateTask(project, taskId, parsed.data);

    res.status(200).json({ data: { task } });
  };

  const remove: RequestHandler = async (req, res) => {
    requireMembership(req);
    const project = requireProject(req);
    const { taskId } = parseTaskParams(req.params);

    const task = await deleteTask(project, taskId);

    res.status(200).json({ data: { task } });
  };

  return { list, create, get, update, remove };
}
