package main

import "context"

type adbFunc func(context.Context, string, ...string) (string, error)
