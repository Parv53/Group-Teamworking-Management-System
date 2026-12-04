import * as service from '../services/assignments.service.js'

export async function listSubjects(req, res, next) {
  try {
    const subjects = await service.listSubjects(req.user.id)
    res.json({ subjects })
  } catch (err) {
    next(err)
  }
}

export async function createSubject(req, res, next) {
  try {
    const subject = await service.createSubject(req.user.id, req.body)
    res.status(201).json({ subject })
  } catch (err) {
    next(err)
  }
}

export async function listAssignments(req, res, next) {
  try {
    const assignments = await service.listAssignments(req.user.id, { subjectId: req.query.subjectId })
    res.json({ assignments })
  } catch (err) {
    next(err)
  }
}

export async function getAssignment(req, res, next) {
  try {
    const assignment = await service.getAssignmentById(req.user.id, req.params.id)
    res.json({ assignment })
  } catch (err) {
    next(err)
  }
}

export async function createAssignment(req, res, next) {
  try {
    const assignment = await service.createAssignment(req.user, req.body)
    res.status(201).json({ assignment })
  } catch (err) {
    next(err)
  }
}

export async function updateAssignment(req, res, next) {
  try {
    const assignment = await service.updateAssignment(req.user.id, req.params.id, req.body)
    res.json({ assignment })
  } catch (err) {
    next(err)
  }
}

export async function deleteAssignment(req, res, next) {
  try {
    const result = await service.deleteAssignment(req.user.id, req.params.id)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function inviteMember(req, res, next) {
  try {
    const member = await service.inviteMember(req.user, req.params.id, req.body)
    res.status(201).json({ member })
  } catch (err) {
    next(err)
  }
}

export async function joinAssignment(req, res, next) {
  try {
    const result = await service.joinAssignment(req.user, req.params.id)
    res.json(result)
  } catch (err) {
    next(err)
  }
}
