import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import * as controller from '../controllers/submodules.controller.js'

const router = Router()

router.use(requireAuth)

router.get('/assignment/:assignmentId', controller.list)
router.post('/', controller.create)
router.get('/:submoduleId/messages', controller.listMessages)
router.post('/:submoduleId/messages', controller.postMessage)
router.post('/:submoduleId/summary', controller.summarize)

export default router
