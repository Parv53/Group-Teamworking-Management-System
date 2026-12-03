import * as service from '../services/notifications.service.js'

export async function list(req, res, next) {
  try {
    const notifications = await service.listForUser(req.user.id)
    res.json({ notifications })
  } catch (err) {
    next(err)
  }
}

export async function markRead(req, res, next) {
  try {
    const notification = await service.markRead(req.params.notificationId)
    res.json({ notification })
  } catch (err) {
    next(err)
  }
}

export async function markAllRead(req, res, next) {
  try {
    const result = await service.markAllRead(req.user.id)
    res.json(result)
  } catch (err) {
    next(err)
  }
}
