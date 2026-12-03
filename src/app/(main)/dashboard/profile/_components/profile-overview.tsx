import { Users } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

import type { ProfileRecord } from "./profile-data";

interface ProfileOverviewProps {
  profile: ProfileRecord;
}

export function ProfileOverview({ profile }: ProfileOverviewProps) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <h2 className="text-card-title">About</h2>
        <p className="text-muted-foreground text-body">{profile.bio}</p>
      </div>

      <Separator className="my-4" />

      <div className="flex flex-col gap-2">
        <h2 className="text-card-title">Work details</h2>
        <div className="grid gap-8 sm:grid-cols-2 xl:grid-cols-3 xl:gap-12">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground text-caption">Contractor ID</span>
              <span className="text-body">{profile.contractorId}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground text-caption">Engagement status</span>
              <span className="text-body">{profile.engagementStatus}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground text-caption">Job level</span>
              <span className="text-body">{profile.jobLevel}</span>
            </div>
          </div>

          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground text-caption">Department</span>
              <span className="text-body">{profile.department}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground text-caption">Team</span>
              <span className="text-body">{profile.team}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground text-caption">Current project</span>
              <span className="text-body">{profile.currentProject}</span>
            </div>
          </div>

          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground text-caption">Start date</span>
              <span className="text-body">{profile.startDate}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground text-caption">Engagement length</span>
              <span className="text-body">{profile.engagementLength}</span>
            </div>
          </div>
        </div>
      </div>

      <Separator className="my-4" />

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-card-title leading-none">Reporting line</h2>
            <p className="text-muted-foreground text-body">Direct manager</p>
          </div>
          <Button size="sm" variant="outline">
            <Users data-icon="inline-start" />
            Org chart
          </Button>
        </div>
        <div className="flex items-center gap-3 py-3">
          <Avatar size="lg">
            <AvatarFallback>{profile.manager.initials}</AvatarFallback>
          </Avatar>
          <div>
            <p className="text-body font-medium">{profile.manager.name}</p>
            <p className="text-muted-foreground text-caption">{profile.manager.role}</p>
          </div>
        </div>
      </div>
    </>
  );
}
