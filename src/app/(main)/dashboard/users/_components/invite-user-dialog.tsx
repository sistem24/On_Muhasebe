"use client";

import { useState, useTransition } from "react";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, UserPlus } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { FormTextField } from "@/app/(main)/auth/_components/form-text-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { inviteUserAction } from "./actions";
import type { RoleOption } from "./tenant-users-view";

const formSchema = z.object({
  name: z.string().trim().min(2, "Ad soyad en az 2 karakter olmalıdır."),
  email: z.email("Geçerli bir e-posta adresi giriniz."),
  roleId: z.string().min(1, "Rol seçiniz."),
});

type InviteValues = z.infer<typeof formSchema>;

export function InviteUserDialog({ roles }: { roles: RoleOption[] }) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const defaultRoleId = roles.find((r) => r.name !== "Firma Yöneticisi")?.id ?? roles[0]?.id ?? "";

  const form = useForm<InviteValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: "", email: "", roleId: defaultRoleId },
  });

  function onSubmit(data: InviteValues) {
    startTransition(async () => {
      const res = await inviteUserAction(data);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${data.email} adresine davet bağlantısı gönderildi.`);
      form.reset({ name: "", email: "", roleId: defaultRoleId });
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <UserPlus />
          Kullanıcı Davet Et
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Kullanıcı davet et</DialogTitle>
          <DialogDescription>
            Davet edilen kişiye şifresini belirleyeceği bir bağlantı e-postayla gönderilir. Bağlantı 1 saat geçerlidir.
          </DialogDescription>
        </DialogHeader>
        <form id="invite-user-form" noValidate onSubmit={form.handleSubmit(onSubmit)}>
          <FieldGroup className="gap-3.5">
            <FormTextField control={form.control} name="name" id="invite-name" label="Ad Soyad" autoComplete="off" />
            <FormTextField
              control={form.control}
              name="email"
              id="invite-email"
              label="E-Posta Adresi"
              type="email"
              placeholder="kisi@firma.com"
              autoComplete="off"
            />
            <Controller
              control={form.control}
              name="roleId"
              render={({ field, fieldState }) => (
                <Field className="gap-1.5" data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="invite-role">Rol</FieldLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="invite-role" className="w-full" aria-invalid={fieldState.invalid}>
                      <SelectValue placeholder="Rol seçiniz" />
                    </SelectTrigger>
                    <SelectContent>
                      {roles.map((role) => (
                        <SelectItem key={role.id} value={role.id}>
                          {role.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={isPending}>
            Vazgeç
          </Button>
          <Button type="submit" form="invite-user-form" disabled={isPending}>
            {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            Davet Gönder
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
