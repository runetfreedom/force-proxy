param([string]$Dll,[int]$Port)
$ErrorActionPreference='Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public class UDPCheck {
 [StructLayout(LayoutKind.Sequential)] public struct Buf { public uint len; public IntPtr buf; }
 [DllImport("kernel32",CharSet=CharSet.Unicode,SetLastError=true)] public static extern IntPtr LoadLibrary(string name);
 [DllImport("ws2_32")] public static extern int WSAStartup(ushort version,IntPtr data);
 [DllImport("ws2_32")] public static extern UIntPtr socket(int family,int type,int protocol);
 [DllImport("ws2_32")] public static extern int bind(UIntPtr s,byte[] addr,int len);
 [DllImport("ws2_32")] public static extern int sendto(UIntPtr s,byte[] data,int len,int flags,byte[] addr,int addrlen);
 [DllImport("ws2_32")] public static extern int WSASendTo(UIntPtr s,ref Buf buf,uint count,out uint sent,uint flags,byte[] addr,int addrlen,IntPtr ov,IntPtr cb);
 [DllImport("ws2_32")] public static extern int closesocket(UIntPtr s);
}
'@
$env:SOCKS5_PROXY_ADDRESS='127.0.0.1'
$env:SOCKS5_PROXY_PORT="$Port"
$env:SOCKS5_PROXY_TIMEOUT='3'
$data=[Runtime.InteropServices.Marshal]::AllocHGlobal(512)
if([UDPCheck]::WSAStartup(0x202,$data) -ne 0){throw 'WSAStartup failed'}
if([UDPCheck]::LoadLibrary($Dll) -eq [IntPtr]::Zero){throw 'DLL load failed'}
$s=[UDPCheck]::socket(2,2,17)
$local=[byte[]]::new(16);$local[0]=2
if([UDPCheck]::bind($s,$local,16) -ne 0){throw 'bind failed'}
$dest=[byte[]](2,0,0x12,0x34,192,0,2,1,0,0,0,0,0,0,0,0)
$payload=[byte[]](1..32)
$a=[UDPCheck]::sendto($s,$payload,32,0,$dest,16)
$buf=[UDPCheck+Buf]::new();$buf.len=32;$buf.buf=[Runtime.InteropServices.Marshal]::AllocHGlobal(32)
[Runtime.InteropServices.Marshal]::Copy($payload,0,$buf.buf,32)
[uint32]$sent=0
$status=[UDPCheck]::WSASendTo($s,[ref]$buf,1,[ref]$sent,0,$dest,16,[IntPtr]::Zero,[IntPtr]::Zero)
[UDPCheck]::closesocket($s) | Out-Null
[Runtime.InteropServices.Marshal]::FreeHGlobal($buf.buf)
[Runtime.InteropServices.Marshal]::FreeHGlobal($data)
@{sendto=$a;WSASendToStatus=$status;WSASendToBytes=$sent} | ConvertTo-Json -Compress
