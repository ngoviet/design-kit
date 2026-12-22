import type { Register } from 'claude-code'

export const register: Register = (on) => {
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const { Box, Text } = $.ui.resolve(e)
    const under = await next(e)
    return (
      <Box flexDirection="column">
        {under}
        {e.props.isWorking ? <Text color="#3a3a3a">working</Text> : null}
      </Box>
    )
  })
}
