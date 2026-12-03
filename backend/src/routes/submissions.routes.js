import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import * as controller from '../controllers/submissions.controller.js'

const router = Router()

router.use(requireAuth)

router.get('/assignment/:assignmentId', controller.list)
router.post('/', controller.create)
router.patch('/:requirementId', controller.update)

export default router
