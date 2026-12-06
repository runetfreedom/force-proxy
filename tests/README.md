# UDP send byte-count regression

On Windows x64, build `force-proxy.dll` with the solution's Release/x64
configuration and its Detours dependency. With Node.js and PowerShell installed,
run from the repository root:

```powershell
node tests/udp-send.cjs ./x64/Release/force-proxy.dll
```

The test starts a SOCKS5 UDP ASSOCIATE server on ephemeral loopback ports,
loads the DLL in a separate PowerShell process and sends a 32-byte payload
using both `sendto` and synchronous `WSASendTo`.
It checks that both APIs report 32 payload bytes, while the relay receives
42 bytes containing the correct SOCKS5 destination header and unchanged payload.
No traffic leaves the machine.

The unpatched DLL fails the default expectation. To record the old result:

```powershell
node tests/udp-send.cjs ./path/to/original/force-proxy.dll 42
```

Set `PSH_EXE` to a PowerShell executable if it is not available as
`powershell.exe`. These tests cover synchronous IPv4 sends only; they do not
validate overlapped completion handling.
