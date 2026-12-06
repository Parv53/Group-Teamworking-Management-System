import * as service from '../services/submodules.service.js'
import { getMembership } from '../services/access.js'

export async function list(req, res, next) {
  try {
    // Must belong to the assignment before anything is listed (or auto-created).
    await getMembership(req.user, req.params.assignmentId)
    const submodules = await service.listByAssignment(req.params.assignmentId, req.user)
    res.json({ submodules })
  } catch (err) {
    next(err)
  }
}

export async function create(req, res, next) {
  try {
    const submodule = await service.createSubmodule(req.user, req.body)
    res.status(201).json({ submodule })
  } catch (err) {
    next(err)
  }
}

export async function listMessages(req, res, next) {
  try {
    await service.assertChatroomAccess(req.user, req.params.submoduleId)
    const result = await service.listMessages(req.params.submoduleId)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function postMessage(req, res, next) {
  try {
    await service.assertChatroomAccess(req.user, req.params.submoduleId)
    const message = await service.postMessage(req.user, req.params.submoduleId, req.body)
    res.status(201).json({ message })
  } catch (err) {
    next(err)
  }
}

export async function summarize(req, res, next) {
  try {
    await service.assertChatroomAccess(req.user, req.params.submoduleId)
    const summary = await service.summarizeChatroom(req.params.submoduleId)
    res.json({ summary })
  } catch (err) {
    next(err)
  }
}
