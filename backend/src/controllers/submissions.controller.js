import * as service from '../services/submissions.service.js'

export async function list(req, res, next) {
  try {
    const requirements = await service.listByAssignment(req.params.assignmentId)
    res.json({ requirements })
  } catch (err) {
    next(err)
  }
}

export async function create(req, res, next) {
  try {
    const requirement = await service.createRequirement(req.body)
    res.status(201).json({ requirement })
  } catch (err) {
    next(err)
  }
}

export async function update(req, res, next) {
  try {
    const requirement = await service.updateRequirement(req.params.requirementId, req.body)
    res.json({ requirement })
  } catch (err) {
    next(err)
  }
}
