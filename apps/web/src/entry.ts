import { Runtime } from 'foldkit'

import { Message, Model, init, update, view } from './main'
import { subscriptions } from './subscription'

const application = Runtime.makeApplication({
  Model,
  init,
  update,
  view,
  subscriptions,
  routing: {
    onUrlRequest: request => Message.ClickedLink({ request }),
    onUrlChange: url => Message.ChangedUrl({ url }),
  },
  container: document.getElementById('root'),
  devTools: { Message },
})

Runtime.run(application)
