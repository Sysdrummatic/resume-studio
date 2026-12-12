# Dashboard: retry a LiveCV action after an error

Run with a synthetic Saved Version in a local test environment. No live account
or production requests are needed.

1. For **Publish**, **Unpublish**, and **Delete**, simulate a disconnected request
   or an HTTP 500 response without a JSON body. Expect a visible error; the
   version and its publication status should not change.
2. On a failed publish, check that the dialog still contains the original
   choices. On a failed delete, check that the confirmation remains open and
   the **Delete** button can be used again.
3. Restore a successful response and retry. Expect the requested state change.
   The delete confirmation closes only after the operation succeeds.
