import nodemailer from 'nodemailer';
import {AppError} from './security';
import type {ResetMail} from './password-reset';
import {logoBase64} from './password-reset-logo';

const e=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const subject='KoyuncuPort | Şifre Yenileme Doğrulama Kodu';
const mailLogo='koyuncu-grup-password-reset';

export function resetMessage(mail:ResetMail){
 const name=e(mail.name),code=e(mail.code);
 const text=`Sayın ${mail.name},

KoyuncuPort hesabınız için şifre yenileme talebi alınmıştır.
Yeni şifrenizi belirlemek için aşağıdaki doğrulama kodunu kullanınız.

Doğrulama kodunuz: ${mail.code}
Kodunuz 10 dakika süreyle geçerlidir.

Güvenliğiniz için bu kodu kimseyle paylaşmayınız.
Bu talebi siz oluşturmadıysanız e-postayı dikkate almayınız.

Saygılarımızla,
Koyuncu Grup | Bilgi Teknolojileri

Bu e-posta otomatik olarak oluşturulmuştur. Lütfen yanıtlamayınız.
Birlikte Daha Güçlüyüz`;
 const html=`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="format-detection" content="telephone=no"></head>
 <body style="margin:0;background:#fff;color:#262626;font-family:Arial,Helvetica,sans-serif;font-size:15px;">
 <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:720px;background:#fff"><tr><td style="padding:30px 38px 22px">
 <img src="cid:${mailLogo}" alt="Koyuncu Grup" width="142" style="display:block;width:142px;max-width:100%;height:auto;border:0;">
 </td></tr><tr><td style="padding:0 38px"><div style="border-top:2px solid #0b2945;"></div></td></tr>
 <tr><td style="padding:24px 38px 16px">
 <h1 style="font-size:22px;line-height:1.25;color:#0b2945;margin:0 0 24px;font-weight:bold;">Şifre Yenileme</h1>
 <p style="margin:0 0 16px;line-height:1.55;"><strong>Sayın ${name},</strong></p>
 <p style="margin:0;line-height:1.55;">KoyuncuPort hesabınız için şifre yenileme talebi alınmıştır.<br>Yeni şifrenizi belirlemek için aşağıdaki doğrulama kodunu kullanınız.</p>
 <p style="margin:24px 0 6px;color:#444;font-size:14px;">Doğrulama kodunuz:</p>
 <p style="margin:0 0 20px;color:#0b2945;font-size:34px;line-height:1.15;font-weight:bold;">${code}</p>
 <p style="margin:0 0 20px;line-height:1.55;color:#444;">Kodunuz 10 dakika süreyle geçerlidir.</p>
 <p style="margin:0 0 24px;line-height:1.55;">Güvenliğiniz için bu kodu kimseyle paylaşmayınız.<br>Bu talebi siz oluşturmadıysanız e-postayı dikkate almayınız.</p>
 <p style="margin:0;line-height:1.55;">Saygılarımızla,<br><strong style="color:#0b2945;">Koyuncu Grup | Bilgi Teknolojileri</strong></p>
 </td></tr><tr><td style="padding:12px 38px 30px"><div style="border-top:1px solid #d7dce1;padding-top:14px;">
 <p style="margin:0 0 9px;color:#666;font-size:12px;line-height:1.5;">Bu e-posta otomatik olarak oluşturulmuştur. Lütfen yanıtlamayınız.</p>
 <p style="margin:0;font-size:12px;color:#0b2945;font-weight:bold;">Birlikte Daha Güçlüyüz</p></div>
 </td></tr></table></body></html>`;
 return {to:mail.to,subject,text,html,attachments:[{filename:'koyuncu-grup.png',content:Buffer.from(logoBase64,'base64'),cid:mailLogo,contentType:'image/png'}]};
}
export function smtpSettings(settings:Readonly<Record<string,string|undefined>>=process.env){
 const host=settings.PASSWORD_RESET_SMTP_HOST?.trim(),port=Number(settings.PASSWORD_RESET_SMTP_PORT||465),user=settings.PASSWORD_RESET_SMTP_USER?.trim(),pass=settings.PASSWORD_RESET_SMTP_PASSWORD,from=settings.PASSWORD_RESET_FROM?.trim();
 if(!host||!/^[-A-Za-z0-9.]+$/.test(host)||![465,587].includes(port)||!user||!pass||!from||!/^([^\s@<>]+)@([^\s@<>]+\.[^\s@<>]+)$/.test(from))throw new AppError(503,'Şifre yenileme e-posta servisi henüz hazır değil.');
 return {host,port,secure:port===465,requireTLS:port===587,auth:{user,pass},from};
}
export async function sendPasswordResetMail(mail:ResetMail){
 const {from,...config}=smtpSettings();
 const transport=nodemailer.createTransport({...config,tls:{minVersion:'TLSv1.2',rejectUnauthorized:true},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,logger:false,debug:false});
 try{
  const result=await transport.sendMail({...resetMessage(mail),from:{name:'KoyuncuPort',address:from}});
  if(!result.accepted?.length)throw Error('MAIL_NOT_ACCEPTED');
 }finally{transport.close();}
}
