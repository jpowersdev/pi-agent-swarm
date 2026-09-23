import { Schema, pipe } from 'effect'
import { Route } from 'foldkit'
import { defineRouteUnion, literal, slash, string } from 'foldkit/route'

export const AppRoute = defineRouteUnion({
  Home: {},
  Conversation: { sessionId: Schema.String },
  NotFound: { path: Schema.String },
})
export type AppRoute = typeof AppRoute.Type

export const homeRouter = pipe(Route.root, Route.mapTo(AppRoute.Home))
export const conversationRouter = pipe(
  literal('sessions'),
  slash(string('sessionId')),
  Route.mapTo(AppRoute.Conversation),
)

export const urlToAppRoute = Route.parseUrlWithFallback(
  Route.oneOf(conversationRouter, homeRouter),
  AppRoute.NotFound,
)
